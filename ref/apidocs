# Green Global Technology (GGT) - NVOCC API Reference Documentation

This document provides a comprehensive technical guide to the backend APIs in `reference/DEV-API-VIZ1` and how they are consumed by frontend clients (as referenced in `reference/DEV-VIZ1`). It is designed to enable engineers to easily configure, integrate, and extend all APIs within this mobile application (`MobileCRM`).

---

## 1. Environment & Base URLs

| Environment | Base URL |
| :--- | :--- |
| **Production / Live Azure** | `https://ggt-api.icyforest-a77494ac.southeastasia.azurecontainerapps.io` |
| **Local Development** | `http://localhost:8000` |
| **API Path Prefix** | `/api` |

All application endpoints are accessed via `${BASE_URL}/api/<module>/...` (except root health check endpoints).

---

## 2. Authentication Architecture & Security Protocol

### 2.1 The Password Encryption Requirement (CRITICAL)

The backend implementation (`app/routes/auth.py` and `app/core/security.py`) enforces client-side AES encryption for passwords. Submitting a plaintext password causes the backend to reject the request with `HTTP 400 Password decryption failed`.

#### Encryption Specifications:
- **Algorithm:** AES-256-CBC
- **Key Derivation:** OpenSSL EVP KDF (`MD5(prev + secret_key + salt)`)
- **Secret Key:** `"greenglobalggt"`
- **Format:** Base64-encoded string beginning with the 8-byte magic header `Salted__`, followed by an 8-byte salt and the AES ciphertext.
- **Client Implementation:** Equivalent to `CryptoJS.AES.encrypt(plainPassword, "greenglobalggt").toString()`.

```typescript
// Example: cipherService.ts
import CryptoJS from 'crypto-js';

const SECRET_KEY = 'greenglobalggt';

export const cipherService = {
  encrypt(text: string): string {
    return CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
  },
  decrypt(ciphertext: string): string {
    const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  },
};
```

---

### 2.2 Standard Request Headers

Except for unauthenticated endpoints (`/api/auth/login`, `/api/auth/session-config`, `/api/auth/forgot-password`), all API requests require:

```http
Content-Type: application/json
Authorization: Bearer <access_token>
```

---

### 2.3 Multi-Tenant & Location Context

All entity and operational queries depend on multi-tenancy parameters established upon login:
- `tenantId`: A GUID string (e.g. `00000000-0000-0000-0000-000000000000`) identifying the tenant organization.
- `geoLocationId`: Numeric ID representing the active branch/location (e.g. `1` for CHENNAI).
- `agentId`: Optional numeric agent identifier assigned to the user.
- `userPrincipalId`: Optional numeric principal identifier for restricted role access.

---

## 3. Authentication Endpoints (`/api/auth`)

### 3.1 User Login
- **Method & Route:** `POST /api/auth/login`
- **Authentication:** None required
- **Description:** Authenticates the user with email and AES-encrypted password, returning JWT access & refresh tokens along with user location/agent permissions.

#### Request Body
```json
{
  "email": "user@greenglobal.com",
  "password": "U2FsdGVkX1/..." // MUST be encrypted using cipherService.encrypt(password)
}
```

#### Successful Response (`200 OK`)
```json
{
  "user": {
    "id": "14",
    "role": "admin",
    "role_id": 1,
    "displayName": "Dinesh",
    "email": "grow@vizoroz.com",
    "tenant_id": "8b9e64e1-2fb0-4e11-9a73-631d8ce4a7e9",
    "geo_location_ids": "1,2",
    "geo_location_country_map": "1:101:INDIA,2:102:SINGAPORE",
    "agent_ids": "4,5",
    "location_agent_map": "1:4,2:5",
    "agent_emails": "4:ops@chennaiagent.com:EXPORT"
  },
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```
*Note: Also sets an `HttpOnly` cookie named `refresh_token`.*

#### Error Responses
- `400 Bad Request`: `{"error": "Email and password are required"}` or `{"error": "Password decryption failed"}`
- `401 Unauthorized`: `{"error": "Invalid email address"}` or `{"error": "Invalid password"}` or `{"error": "Account is inactive. Please contact administrator."}`
- `500 Internal Server Error`: `{"detail": "Database connection failed"}`

---

### 3.2 Token Silent Refresh
- **Method & Route:** `POST /api/auth/refresh`
- **Authentication:** None (Uses refresh token payload)
- **Description:** Obtains a fresh access token using the stored refresh token when an access token expires.

#### Request Body
```json
{
  "refresh_token": "<refresh_token_jwt>"
}
```

#### Successful Response (`200 OK`)
```json
{
  "message": "Token refreshed"
}
```
*Important: The new access token is returned in the response header:*
`New-Access-Token: <new_access_token_jwt>`

---

### 3.3 Get Current User Profile
- **Method & Route:** `GET /api/auth/me`
- **Authentication:** `Bearer <access_token>`
- **Description:** Decodes the token session and retrieves updated profile, location access, and agent associations.

#### Successful Response (`200 OK`)
```json
{
  "id": "14",
  "email": "grow@vizoroz.com",
  "role": "admin",
  "role_id": 1,
  "displayName": "Dinesh",
  "tenant_id": "8b9e64e1-2fb0-4e11-9a73-631d8ce4a7e9",
  "geo_location_ids": "1,2",
  "geo_location_country_map": "1:101:INDIA,2:102:SINGAPORE",
  "agent_ids": "4,5",
  "location_agent_map": "1:4,2:5",
  "agent_emails": "4:ops@chennaiagent.com:EXPORT"
}
```

---

### 3.4 Session Configuration
- **Method & Route:** `GET /api/auth/session-config`
- **Authentication:** None
- **Description:** Returns session timeout rules from server environment configuration (used for idle warnings).

#### Successful Response (`200 OK`)
```json
{
  "timeout_minutes": 60,
  "warning_before_seconds": 60
}
```

---

### 3.5 Password Reset Flow

#### Step 1: Request Reset Link
- **Route:** `POST /api/auth/forgot-password`
- **Body:** `{ "Email": "user@greenglobal.com" }`
- **Response:** `{ "Status": true, "Message": "If an active account exists for that email address, a reset link has been sent." }`

#### Step 2: Validate Reset Token
- **Route:** `POST /api/auth/validate-reset-token`
- **Body:** `{ "Token": "<token_string>" }`
- **Response:** `{ "Status": true, "Message": "Token is valid." }`

#### Step 3: Complete Password Reset
- **Route:** `POST /api/auth/reset-password`
- **Body:**
  ```json
  {
    "Token": "<token_string>",
    "NewPassword": "NewPassword123!",
    "ConfirmPassword": "NewPassword123!"
  }
  ```
- **Response:** `{ "Status": true, "Message": "Password has been successfully reset." }`

---

## 4. Special Rate Request (SRR) Approval API (`/api/srrApproval`)

This module manages special rate quote approval workflows on the Mobile CRM dashboard.

### 4.1 SRR Approval Dashboard & List
- **Method & Route:** `GET /api/srrApproval/dashboard/{tenantId}/{geoLocationId}`
- **Query Parameters:**
  - `userPrincipalId` (optional, integer)
  - `agentId` (optional, integer)
- **Description:** Fetches summary metrics (counts by status) and pending approval items.

#### Successful Response (`200 OK`)
```json
{
  "dashboard": {
    "Pending": 12,
    "Approved": 45,
    "Rejected": 3,
    "Requoted": 6
  },
  "list": [
    {
      "Id": 1052,
      "SRRNumber": "SRR2608250304",
      "BookingPartyName": "AB EXPORT IMPORT",
      "ServiceType": "FCL",
      "StatusId": 1
    }
  ]
}
```

---

### 4.2 SRR Approval Detailed View
- **Method & Route:** `GET /api/srrApproval/view/{tenantId}/{srrId}/{geoLocationId}`
- **Query Parameters:** `userPrincipalId`, `agentId`
- **Description:** Retrieves complete SRR data including container lines, tariff customer rates, and principal costs.

#### Successful Response (`200 OK`)
```json
{
  "dashboard": {
    "Pending": 12,
    "Approved": 45,
    "Rejected": 3,
    "Requoted": 6
  },
  "srrHeader": {
    "Id": 1052,
    "SRRNumber": "SRR2608250304",
    "BookingPartyName": "AB EXPORT IMPORT",
    "ValidityTill": "2026-08-25T00:00:00",
    "StatusId": 1
  },
  "containerDetails": [
    {
      "Id": 204,
      "ContainerType": "20GP",
      "Quantity": 2,
      "Commodity": "GENERAL"
    }
  ],
  "tariffRates": [
    {
      "Id": 501,
      "Charge": "OFRT",
      "Container": "20GP",
      "Qty": 2,
      "PaymentTerm": "PREPAID",
      "ManifestRate": 2333,
      "CustomerRate": 3333,
      "Currency": "USD"
    }
  ],
  "tariffCosts": [
    {
      "Id": 601,
      "Charge": "DOF",
      "Container": "20GP",
      "Qty": 2,
      "PaymentTerm": "PREPAID",
      "ManifestRate": 333,
      "PrincipalRate": 333,
      "Currency": "USD"
    }
  ]
}
```

---

### 4.3 Update SRR Approval Status (Approve / Reject / Requote)
- **Method & Route:** `PUT /api/srrApproval/update`
- **Query Parameters (Search Params):**
  - `srrId` (integer, required)
  - `action` (string, required): `'A'` (Approve), `'R'` (Reject), or `'Q'` (Requote)
  - `approvalRemarks` (string, required)
  - `modifiedBy` (integer, required) - user ID
  - `tenantId` (string, required)
  - `geoLocationId` (integer, required)
  - `validityTill` (string, optional - e.g. `'2026-09-30'`)

#### Successful Response (`200 OK`)
```json
{
  "status": true,
  "message": "SRR status updated successfully"
}
```

---

## 5. Export SRR Management API (`/api/srr`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/srr/getAll/{tenantId}/{geoLocationId}` | Get all SRR records for a location |
| `GET` | `/api/srr/getById/{srrId}/{tenantId}/{geoLocationId}` | Get single SRR record by ID |
| `POST` | `/api/srr/save` | Create new SRR quote |
| `PUT` | `/api/srr/update/{srrId}` | Update existing SRR quote |
| `DELETE` | `/api/srr/delete/{srrId}/{tenantId}?modifiedBy=...` | Soft delete SRR record |
| `PUT` | `/api/srr/updateStatus/{srrId}/{statusId}/{tenantId}` | Update SRR workflow status |
| `GET` | `/api/srr/containerDetail/getAll/{tenantId}/{geoLocationId}?srrId=...` | List container line items |
| `POST` | `/api/srr/containerDetail/save` | Add container line item |
| `GET` | `/api/srr/tariffRate/getAll/{tenantId}/{geoLocationId}?srrId=...` | List revenue tariff rates |
| `GET` | `/api/srr/tariffCost/getAll/{tenantId}/{geoLocationId}?srrId=...` | List cost tariff rates |

---

## 6. Booking Management API (`/api/booking`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/booking/get_all/{tenant_id}/{geoLocationId}` | Retrieve all export bookings |
| `GET` | `/api/booking/master/{booking_id}/{tenant_id}/{geoLocationId}` | Retrieve booking master with containers & vessel allocations |
| `POST` | `/api/booking/save` | Create new booking record |
| `PUT` | `/api/booking/update/{booking_id}` | Update booking details |
| `POST` | `/api/booking/containerAcceptance/save` | Accept containers against booking |
| `GET` | `/api/booking/shippingInstruction/{booking_id}/{tenant_id}` | Fetch shipping instructions |

---

## 7. Container Tracking & Inventory API (`/api/containerTracking`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/containerTracking/getByContainerNumber/{containerNumber}/{tenantId}` | Track container moves, history, and status |
| `GET` | `/api/containerTracking/getByBookingNumber/{bookingNumber}/{tenantId}` | Track all containers under a booking |
| `GET` | `/api/containerTracking/downloadExcel/{containerNumber}/{tenantId}` | Export container movement tracking as Excel |

---

## 8. Master Data Lookups

All master data endpoints follow the multi-tenant pattern:

| Category | Endpoint | Description |
| :--- | :--- | :--- |
| **Geo Locations** | `GET /api/geoLocation/getAll/{tenantId}` | Company branches/offices |
| **Countries** | `GET /api/country/getAll/{tenantId}` | Country master list |
| **Cities** | `GET /api/city/getAll/{tenantId}` | City master list |
| **Ports** | `GET /api/port/getAll/{tenantId}` | Sea ports with codes |
| **Vessels** | `GET /api/vessel/getAll/{tenantId}` | Registered ships/vessels |
| **Voyages** | `GET /api/voyage/getAll/{tenantId}` | Voyage schedules |
| **Agents** | `GET /api/agent/getAll/{tenantId}` | Shipping line agents |
| **Principals** | `GET /api/principal/getAll/{tenantId}` | Shipping line principals |
| **Currencies** | `GET /api/currency/getAll/{tenantId}` | Billing currencies |
| **Exchange Rates** | `GET /api/exchangeRate/getAll/{tenantId}` | Currency exchange rates |
| **Users** | `GET /api/users/getAll/{tenantId}` | System users list |

---

## 9. MobileCRM Integration Blueprint

### 9.1 Recommended Architecture for `src/services/`

```
src/services/
├── api.ts              # Core HTTP client with base URL & header management
├── cipherService.ts    # AES password encryption using CryptoJS ('greenglobalggt')
├── authService.ts      # Login, refresh token, session-config, logout
├── srrService.ts       # SRR Approval dashboard, view, update status
└── masterDataService.ts# GeoLocations, countries, ports, vessels
```

### 9.2 Auto Token-Refresh Pattern
When an API responds with `401 Unauthorized` or token expiry:
1. Intercept the response before throwing.
2. Read the stored `refreshToken`.
3. Call `POST /api/auth/refresh` with `{ refresh_token }`.
4. Read `response.headers['new-access-token']`.
5. Update state/storage with the new token.
6. Re-execute the original failed request with the refreshed token.
