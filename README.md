# Tendor

## Setup
1. Install Node.js 18 or newer.
2. Run `npm install`
3. Optional: set your own admin password:
   - Linux/Mac: `ADMIN_PASSWORD=YourStrongPass123 npm start`
   - Windows (PowerShell): `$env:ADMIN_PASSWORD="YourStrongPass123"; npm start`
4. Open http://localhost:3000

Admin login: Kumarvivek8576@gmail.com with your admin password (default 1234, change it before going live).

## Earnings
- Upload a video: ₹1
- 100,000 views: ₹5 (once per video)
- 1,000,000 views: ₹10 (once per video)

## Known limitations
- Sessions are in memory and reset on restart.
- Data is stored in db.json; use PostgreSQL or MongoDB for real traffic.
- Views are not de-duplicated; add rate limiting and bot detection before paying real money.
- Videos are stored on local disk; use FFmpeg and S3/Cloudflare R2 in production.
- Payments need a gateway (e.g. Razorpay) plus KYC and TDS compliance.
