variable "project_name" {
  type        = string
  description = "CloudPilot project slug"
}

variable "aws_region" {
  type        = string
  default     = "us-east-1"
}

variable "container_image" {
  type        = string
  description = "ECR Docker image URI"
}

variable "container_port" {
  type        = number
  default     = 3000
}

variable "cpu" {
  type        = string
  default     = "256"
}

variable "memory" {
  type        = string
  default     = "512"
}
