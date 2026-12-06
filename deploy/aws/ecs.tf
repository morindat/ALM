locals {
  public_base_url = var.site_url != "" ? trimsuffix(var.site_url, "/") : "http://${aws_lb.web.dns_name}"
}

resource "aws_ecs_cluster" "this" {
  name = "${var.project}-${var.environment}"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_cloudwatch_log_group" "web" {
  name              = "/ecs/${var.project}-${var.environment}/web"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/ecs/${var.project}-${var.environment}/worker"
  retention_in_days = 14
}

locals {
  common_environment = [
    { name = "NODE_ENV", value = "production" },
    { name = "AUTH_TRUST_HOST", value = "true" },
    { name = "AUTH_URL", value = local.public_base_url },
    { name = "NEXTAUTH_URL", value = local.public_base_url },
    { name = "NEXT_PUBLIC_SITE_URL", value = local.public_base_url },
    { name = "ALLOWED_EMAIL_DOMAIN", value = var.allowed_email_domain },
    { name = "DEMO_AUTH", value = var.demo_auth ? "true" : "false" },
    { name = "EMAIL_DELIVERY", value = "ses" },
    { name = "AWS_REGION", value = var.aws_region },
    { name = "SES_FROM_EMAIL", value = var.ses_from_email },
    { name = "SES_FROM_NAME", value = var.ses_from_name },
    { name = "SES_CONFIGURATION_SET", value = aws_sesv2_configuration_set.this.configuration_set_name },
    { name = "S3_BUCKET", value = aws_s3_bucket.covers.bucket },
    { name = "S3_REGION", value = var.aws_region },
    { name = "S3_PUBLIC_BASE_URL", value = "https://${aws_cloudfront_distribution.covers.domain_name}" },
    { name = "CLOUDFRONT_DOMAIN", value = aws_cloudfront_distribution.covers.domain_name },
  ]

  common_secrets = [
    { name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url.arn },
    { name = "AUTH_SECRET", valueFrom = aws_secretsmanager_secret.auth_secret.arn },
    { name = "CRON_SECRET", valueFrom = aws_secretsmanager_secret.cron_secret.arn },
    { name = "AUTH_GOOGLE_ID", valueFrom = aws_secretsmanager_secret.google_client_id.arn },
    { name = "AUTH_GOOGLE_SECRET", valueFrom = aws_secretsmanager_secret.google_client_secret.arn },
  ]

  web_container = {
    name      = "web"
    image     = "${aws_ecr_repository.app.repository_url}:${var.image_tag}"
    essential = true
    portMappings = [{
      containerPort = 3000
      hostPort      = 3000
      protocol      = "tcp"
    }]
    environment = local.common_environment
    secrets     = local.common_secrets
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.web.name
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "web"
      }
    }
  }

  worker_container = {
    name      = "worker"
    image     = "${aws_ecr_repository.app.repository_url}:${var.image_tag}"
    essential = true
    command   = ["node", "scripts/email-worker.mjs"]
    environment = concat(local.common_environment, [
      { name = "EMAIL_WORKER_INTERVAL_MS", value = "15000" },
      { name = "EMAIL_WORKER_BATCH_SIZE", value = "25" },
    ])
    secrets = local.common_secrets
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.worker.name
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "worker"
      }
    }
  }

  migration_container = {
    name      = "migrate"
    image     = "${aws_ecr_repository.app.repository_url}:${var.image_tag}"
    essential = true
    command   = ["npx", "tsx", "scripts/migrate.ts"]
    environment = [
      { name = "NODE_ENV", value = "production" },
    ]
    secrets = [
      { name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url.arn },
    ]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.web.name
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "migrate"
      }
    }
  }
}

resource "aws_ecs_task_definition" "web" {
  family                   = "${var.project}-${var.environment}-web"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.task_cpu
  memory                   = var.task_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([local.web_container])
}

resource "aws_ecs_task_definition" "worker" {
  family                   = "${var.project}-${var.environment}-worker"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.task_cpu
  memory                   = var.task_memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([local.worker_container])
}

resource "aws_ecs_task_definition" "migrate" {
  family                   = "${var.project}-${var.environment}-migrate"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([local.migration_container])
}

resource "aws_ecs_service" "web" {
  name            = "${var.project}-${var.environment}-web"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.web.arn
  desired_count   = var.web_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.web.arn
    container_name   = "web"
    container_port   = 3000
  }

  health_check_grace_period_seconds = 60
  enable_execute_command            = true

  depends_on = [aws_lb_listener.http]
}

resource "aws_ecs_service" "worker" {
  name            = "${var.project}-${var.environment}-worker"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.worker_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = false
  }

  enable_execute_command = true
}
