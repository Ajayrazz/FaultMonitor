# API Documentation

This document describes the REST API contract for the KSPDB Fault Monitor system. All endpoints are prefixed with `/`.

## Authentication

Except for the Customer Complaints submission endpoint and Login endpoint, **all API routes are secured** and require a JSON Web Token (JWT) provided in the `Authorization` header:

```http
Authorization: Bearer <your_jwt_token>
```

---

## Auth

### POST `/auth/login`
Authenticates an operator and returns a JWT token.

**Request Body:**
```json
{
  "username": "admin",
  "password": "password123"
}
```

**Response (200 OK):**
```json
{
  "token": "eyJhbG...",
  "username": "admin"
}
```

---

## Incidents

### GET `/incidents`
Retrieves a list of all active network incidents.

**Response (200 OK):**
```json
[
  {
    "id": 1,
    "type": "cascade_failure",
    "root_cause_pole_id": 45,
    "affected_customers": 120,
    "started_at": "2024-05-15T09:30:00Z"
  }
]
```

### GET `/incidents/:id`
Retrieves detailed information for a specific incident, including the AI-generated plain-English summary.

**Response (200 OK):**
```json
{
  "id": 1,
  "type": "cascade_failure",
  "root_cause_pole_id": 45,
  "started_at": "2024-05-15T09:30:00Z",
  "resolved_at": null,
  "summary": "At 09:30 AM, a cascade failure occurred originating at pole #45...",
  "affected_poles": [45, 46, 47, 48]
}
```

---

## Grid Topology (Poles)

### GET `/poles`
Retrieves the coordinates and current status (active/offline) of all utility poles for rendering on the map.

**Response (200 OK):**
```json
[
  {
    "id": 1,
    "lat": 12.9716,
    "lng": 77.5946,
    "type": "transformer",
    "state": "active"
  },
  {
    "id": 2,
    "lat": 12.9720,
    "lng": 77.5950,
    "type": "pole",
    "state": "offline"
  }
]
```

---

## Customer Complaints

### POST `/complaints`
*(Public - No Auth Required)*
Submits a new customer outage report.

**Request Body:**
```json
{
  "customer_name": "John Doe",
  "phone": "+91 98765 43210",
  "address_description": "Near the main street junction, all lights went out."
}
```

**Response (201 Created):**
```json
{
  "id": 101,
  "customer_name": "John Doe",
  "status": "open"
}
```

### GET `/complaints`
Retrieves all customer complaints.

**Response (200 OK):**
```json
[
  {
    "id": 101,
    "customer_name": "John Doe",
    "phone": "+91 98765 43210",
    "address_description": "Near the main street junction...",
    "status": "open",
    "created_at": "2024-05-15T10:00:00Z"
  }
]
```

### PATCH `/complaints/:id/status`
Updates the resolution status of a specific complaint.

**Request Body:**
```json
{
  "status": "resolved"
}
```

---

## System Operations

### GET `/health`
Returns the status of the API and its connection to the database.

**Response (200 OK):**
```json
{
  "status": "healthy",
  "db": "connected"
}
```

### POST `/simulator/trigger`
Forces the simulation engine to immediately calculate and generate new faults in the grid. Used primarily for testing and demonstration.

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Simulation triggered"
}
```
