 
 ```mermaid
 graph TB
     subgraph Client
         Browser["Browser<br/>Next.js :3000"]
     end
 
     subgraph Server["Go Server :8080"]
         MW["Middleware Chain<br/>recover to logger to cors to ratelimit to<br/>csrf to auth to rls to security to reqid to bodylimit"]
         Router["net/http ServeMux"]
         Catalog["catalog.Handler<br/>GET /api/colleges"]
         Identity["identity.Handler<br/>POST /api/auth/*<br/>(code exists, not mounted)"]
     end
 
     subgraph Infra
         PG[("PostgreSQL :5432<br/>6 schemas, RLS")]
         VK[("Valkey :6379<br/>rate limit, CSRF")]
         R2["Cloudflare R2<br/>(stub)"]
     end
 
     subgraph External
         DL["DigiLocker<br/>(disabled, kept for re-enable)"]
         RZ["Razorpay<br/>(disabled — mock-only payments)"]
     end
 
     Browser -->|"/api/*"| MW
     MW --> Router
     Router --> Catalog
     Router -->|"/api/auth, /api/applications, /api/student, ..."| Identity
     Catalog --> PG

(Showing lines 25-54 of 770. Use offset=55 to continue.)