resource "aws_sesv2_email_identity" "this" {
  email_identity = var.ses_domain != "" ? var.ses_domain : var.ses_from_email
}

resource "aws_sesv2_configuration_set" "this" {
  configuration_set_name = "${var.project}-${var.environment}"

  delivery_options {
    tls_policy = "REQUIRE"
  }

  reputation_options {
    reputation_metrics_enabled = true
  }

  sending_options {
    sending_enabled = true
  }
}
