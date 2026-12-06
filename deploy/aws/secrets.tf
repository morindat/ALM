resource "random_password" "db" {
  length           = 32
  special          = true
  override_special = "-_"
}

resource "random_password" "auth" {
  length  = 48
  special = false
}

resource "random_password" "cron" {
  length  = 48
  special = false
}

resource "aws_secretsmanager_secret" "database_url" {
  name                    = "${var.project}/${var.environment}/database-url"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "database_url" {
  secret_id = aws_secretsmanager_secret.database_url.id
  secret_string = format(
    "postgresql://%s:%s@%s/%s",
    var.db_username,
    urlencode(random_password.db.result),
    aws_db_instance.this.endpoint,
    var.db_name,
  )
}

resource "aws_secretsmanager_secret" "auth_secret" {
  name                    = "${var.project}/${var.environment}/auth-secret"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "auth_secret" {
  secret_id     = aws_secretsmanager_secret.auth_secret.id
  secret_string = random_password.auth.result
}

resource "aws_secretsmanager_secret" "cron_secret" {
  name                    = "${var.project}/${var.environment}/cron-secret"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "cron_secret" {
  secret_id     = aws_secretsmanager_secret.cron_secret.id
  secret_string = random_password.cron.result
}

resource "aws_secretsmanager_secret" "google_client_id" {
  name                    = "${var.project}/${var.environment}/google-client-id"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "google_client_id" {
  secret_id     = aws_secretsmanager_secret.google_client_id.id
  secret_string = var.google_client_id
}

resource "aws_secretsmanager_secret" "google_client_secret" {
  name                    = "${var.project}/${var.environment}/google-client-secret"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "google_client_secret" {
  secret_id     = aws_secretsmanager_secret.google_client_secret.id
  secret_string = var.google_client_secret
}
