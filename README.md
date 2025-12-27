# E-Commerce Microservices Platform - Backend

A scalable e-commerce platform built with microservices architecture using Node.js, Express, and MySQL.

## 🏗️ Architecture

This project consists of 11 microservices + API Gateway:

- **API Gateway (3000)** - Single entry point, routing, authentication
- **Auth Service (3001)** - User authentication with JWT
- **App Service (3002)** - Application configuration
- **Logger Service (3003)** - Centralized logging
- **Database Service (4000)** - Universal database abstraction
- **Session Service (3004)** - Session management
- **Placeholder Service (3005)** - Test data generation
- **Product Service (3006)** - Product catalog
- **Cart Service (3007)** - Shopping cart
- **Order Service (3008)** - Order processing
- **Reports Service (3009)** - Analytics & BI
- **Offers Service (3010)** - Promotions & discounts

## 🚀 Quick Start

### Prerequisites

- Node.js v14+
- MySQL 8.0+
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/ecommerce-backend.git
cd ecommerce-backend
```

2. Install dependencies for all services:
```bash
# Install for each service
cd api-gateway && npm install && cd ..
cd database-service && npm install && cd ..
cd auth-service && npm install && cd ..
cd logger-service && npm install && cd ..
```

3. Setup database:
```bash
# Create database
mysql -u root -p < setup.sql

# Create logger tables
mysql -u root -p < logger-service/schema.sql
```

4. Configure environment:
```bash
# Copy environment example files
cp api-gateway/.env.example api-gateway/.env
# Update with your configuration
```

5. Start services:
```bash
# Terminal 1: Database Service
cd database-service
npm start

# Terminal 2: Auth Service
cd auth-service
npm start

# Terminal 3: Logger Service
cd logger-service
npm start

# Terminal 4: API Gateway
cd api-gateway
npm start
```

## 📊 Service Status

| Service | Port | Status | Description |
|---------|------|--------|-------------|
| API Gateway | 3000 | ✅ Ready | Request routing & authentication |
| Auth Service | 3001 | ✅ Ready | User authentication |
| Logger Service | 3003 | ✅ Ready | Centralized logging |
| Database Service | 4000 | ✅ Ready | Database abstraction |
| Session Service | 3004 | 🚧 In Progress | Session management |
| Product Service | 3006 | 📋 Planned | Product catalog |
| Cart Service | 3007 | 📋 Planned | Shopping cart |
| Order Service | 3008 | 📋 Planned | Order processing |
| Reports Service | 3009 | 📋 Planned | Analytics |
| Offers Service | 3010 | 📋 Planned | Promotions |

## 🧪 Testing

Test the API Gateway:
```bash
curl http://localhost:3000/health
```

Test authentication:
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"password123"}'
```

## 📚 Documentation

Each service has its own README with detailed documentation:

- [API Gateway Documentation](./api-gateway/README.md)
- [Auth Service Documentation](./auth-service/README.md)
- [Logger Service Documentation](./logger-service/README.md)
- [Database Service Documentation](./database-service/README.md)

## 🛠️ Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MySQL
- **Authentication:** JWT
- **API Gateway:** Express with custom routing

## 📝 API Documentation

API Gateway exposes all services through `http://localhost:3000/api/*`

- **Auth:** `/api/auth/*`
- **Products:** `/api/products/*`
- **Cart:** `/api/cart/*`
- **Orders:** `/api/orders/*`
- **Reports:** `/api/reports/*`
- **Logs:** `/api/logs/*`

## 🔐 Security

- JWT-based authentication
- Rate limiting (100 req/15min)
- CORS protection
- Input validation
- SQL injection prevention

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License.

## 👥 Authors

- Your Name - Initial work

## 🙏 Acknowledgments

- Node.js community
- Express.js framework
- MySQL database