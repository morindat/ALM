variable "aws_region" {
  description = "AWS region used for ECS, RDS, S3, SES and CloudWatch."
  type        = string
  default     = "ap-south-1"
}

variable "project" {
  description = "Short project name used in resource names."
  type        = string
  default     = "ashoka-library"
}

variable "environment" {
  description = "Deployment environment name."
  type        = string
  default     = "demo"
}

variable "vpc_cidr" {
  description = "CIDR for the dedicated VPC."
  type        = string
  default     = "10.42.0.0/16"
}

variable "public_subnet_cidrs" {
  description = "Two public subnet CIDRs, one per availability zone."
  type        = list(string)
  default     = ["10.42.1.0/24", "10.42.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "Two private subnet CIDRs, one per availability zone."
  type        = list(string)
  default     = ["10.42.11.0/24", "10.42.12.0/24"]
}

variable "image_tag" {
  description = "Container image tag pushed to ECR."
  type        = string
  default     = "latest"
}

variable "web_desired_count" {
  description = "Number of web tasks."
  type        = number
  default     = 1
}

variable "worker_desired_count" {
  description = "Number of email/jobs worker tasks."
  type        = number
  default     = 1
}

variable "task_cpu" {
  description = "Fargate CPU units for web and worker tasks."
  type        = string
  default     = "512"
}

variable "task_memory" {
  description = "Fargate memory MiB for web and worker tasks."
  type        = string
  default     = "1024"
}

variable "db_instance_class" {
  description = "RDS instance class. db.t4g.micro is the cheapest demo choice."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_name" {
  description = "Initial database name."
  type        = string
  default     = "ashoka_library"
}

variable "db_username" {
  description = "RDS master username."
  type        = string
  default     = "ashoka"
}

variable "allowed_email_domain" {
  description = "Domain accepted by Google sign-in."
  type        = string
  default     = "ashoka.edu.in"
}

variable "demo_auth" {
  description = "Enable the typed-email demo login. Keep false in production."
  type        = bool
  default     = false
}

variable "site_url" {
  description = "Public HTTPS URL. Leave empty to use the ALB DNS name over HTTP for a first demo."
  type        = string
  default     = ""
}

variable "certificate_arn" {
  description = "Optional ACM certificate ARN for an HTTPS listener."
  type        = string
  default     = ""
}

variable "google_client_id" {
  description = "Google OAuth client id. Leave empty to disable Google sign-in."
  type        = string
  default     = ""
  sensitive   = true
}

variable "google_client_secret" {
  description = "Google OAuth client secret. Leave empty to disable Google sign-in."
  type        = string
  default     = ""
  sensitive   = true
}

variable "ses_from_email" {
  description = "Verified SES sender address, for example library@example.edu."
  type        = string
}

variable "ses_from_name" {
  description = "Display name on outgoing mail."
  type        = string
  default     = "Ashoka Library"
}

variable "ses_domain" {
  description = "Optional domain to verify in SES, for example example.edu. Leave empty to verify only ses_from_email."
  type        = string
  default     = ""
}

variable "cover_bucket_name" {
  description = "Globally unique S3 bucket name for cover images."
  type        = string
}
