# Mobile UI sandbox fixtures

`src/data` backs only `mockTransport` while `AARVETHU_TRANSPORT=mock`. It is a
mobile UI sandbox, not a substitute for PostgreSQL, Valkey, R2, gateway, or the
server's internal mock payment gateway. At gateway cutover, implement the
approved mobile bearer-token grant, set `AARVETHU_TRANSPORT=gateway`, and delete
this folder plus `src/lib/transports/mockTransport.ts`. The configure script
generates the gateway import. The only monetary-looking responses are 900ms `MOCK_TXN` sandbox
transactions; no money is collected.
