output "alb_dns_name" {
  value = module.networking.alb_dns_name
}

output "service_url" {
  value = "http://${module.networking.alb_dns_name}"
}

output "ecs_cluster_name" {
  value = module.ecs.cluster_name
}

output "ecs_service_name" {
  value = module.ecs.service_name
}
