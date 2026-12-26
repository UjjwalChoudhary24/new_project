export interface HealthResponse {
  status: string
  app_name: string
  version: string
  environment: string
}

export interface ComponentStatus {
  status: string
  detail: string
}

export interface ReadinessResponse {
  status: string
  app_name: string
  version: string
  database: ComponentStatus
  ai_provider: ComponentStatus
  pdf_engine: ComponentStatus
}

export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    details?: Array<{ field: string; message: string }>
  }
}
