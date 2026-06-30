# Deployment Sketch (illustrative, not production-hardened)

This is a minimal sketch of how this MVP could be hosted on AWS. It's meant to
show the shape of the topology, not serve as a deploy-ready module — no
security groups, secrets management, or HA configuration are fully fleshed
out here.

## Topology

```
Route 53 → ALB → ECS Fargate (frontend, nginx)
                → ECS Fargate (backend, Node/Express + cron worker)
                       │
                       ▼
              MongoDB Atlas (managed, free/shared tier for MVP)
              or DocumentDB if staying fully in-VPC
```

- **Frontend & backend** as two separate ECS Fargate services behind an ALB,
  path-based routing (`/api/*` → backend target group, everything else →
  frontend target group) — mirrors the same nginx-proxies-to-backend pattern
  used locally in `docker-compose.yml`, just at the load-balancer layer instead
  of in-container.
- **MongoDB** — for an MVP this scale, a managed MongoDB Atlas free/shared
  cluster is the pragmatic choice over self-hosting DocumentDB; it removes an
  entire stateful service from the infra to operate. If staying fully inside
  one VPC is a hard requirement, swap in DocumentDB instead.
- **The cron worker** stays inside the backend Fargate task (same as locally)
  at this scale. If interval requirements tightened (sub-10s) or monitor count
  grew into the thousands, that's the point where it'd move to its own
  Fargate service or a scheduled Lambda, decoupled from request-serving.

## Terraform sketch (excerpt — ECS service + task definition for backend)

```hcl
resource "aws_ecs_cluster" "uptime_monitor" {
  name = "uptime-monitor-cluster"
}

resource "aws_ecs_task_definition" "backend" {
  family                   = "uptime-monitor-backend"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.ecs_execution.arn

  container_definitions = jsonencode([
    {
      name      = "backend"
      image     = "${aws_ecr_repository.backend.repository_url}:latest"
      portMappings = [{ containerPort = 5000 }]
      environment = [
        { name = "PORT", value = "5000" },
        { name = "MONGO_URI", value = var.mongo_uri }, # from a secret in practice
        { name = "CRON_TICK_SECONDS", value = "15" },
        { name = "PING_CONCURRENCY", value = "15" }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = "/ecs/uptime-monitor-backend"
          "awslogs-region"        = var.aws_region
          "awslogs-stream-prefix" = "backend"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "backend" {
  name            = "uptime-monitor-backend"
  cluster         = aws_ecs_cluster.uptime_monitor.id
  task_definition = aws_ecs_task_definition.backend.arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = var.private_subnet_ids
    security_groups = [aws_security_group.backend.id]
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.backend.arn
    container_name    = "backend"
    container_port    = 5000
  }
}
```

The frontend service follows the same shape (port 80 instead of 5000, no
`MONGO_URI`), routed via a second ALB target group with a `/api/*` path rule
sending traffic to the backend target group instead.

## What's deliberately left out of this sketch

Secrets management (would use AWS Secrets Manager for `MONGO_URI` rather than
a plain variable), autoscaling policies, WAF/security groups beyond the
basics, multi-AZ specifics, and CI/CD wiring (ECR push → task definition
update → service deploy). These are real production concerns but out of scope
for an MVP deployment sketch.
