import express from "express"
import cors from "cors"
import dotenv from "dotenv"
import mongoose from "mongoose"
import cookieParser from "cookie-parser"
import path from "path"
import { fileURLToPath } from "url"
import fs from "fs"

// Import routes
import authRoutes from "./routes/auth.route.js"
import userRoutes from "./routes/user.route.js"
import taskRoutes from "./routes/task.route.js"
import reportRoutes from "./routes/report.route.js"

// Configure environment variables
dotenv.config()

// Get directory name in ES module
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Connect to MongoDB
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.error("MongoDB connection error:", err))

const app = express()

// CORS configuration
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5001'
].filter(Boolean) // Remove any undefined values

// CORS middleware
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true)
    
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.'
      return callback(new Error(msg), false)
    }
    return callback(null, true)
  },
  credentials: true,
  exposedHeaders: ['set-cookie']
}))

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('X-XSS-Protection', '1; mode=block')
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  next()
})

app.use(express.json())
app.use(cookieParser())

// API Routes
app.use("/api/auth", authRoutes)
app.use("/api/users", userRoutes)
app.use("/api/tasks", taskRoutes)
app.use("/api/reports", reportRoutes)

// Serve static files from uploads directory
app.use("/uploads", express.static(path.join(__dirname, "uploads")))

// In production, serve static files and handle client-side routing
if (process.env.NODE_ENV === 'production') {
  // Try multiple possible locations for the frontend build
  const possibleFrontendPaths = [
    path.join(process.cwd(), '..', 'frontend', 'dist'),  // Render's path (from backend directory)
    path.join(process.cwd(), 'frontend', 'dist'),         // Alternative path
    '/opt/render/project/src/frontend/dist',              // Absolute path in Render
    path.join(process.cwd(), '..', '..', 'frontend', 'dist')  // Fallback path
  ]
  
  let frontendPath
  console.log('Searching for frontend build in:', possibleFrontendPaths)
  
  for (const possiblePath of possibleFrontendPaths) {
    const indexPath = path.join(possiblePath, 'index.html')
    console.log(`Checking for index.html at: ${indexPath}`)
    
    try {
      if (fs.existsSync(indexPath)) {
        frontendPath = possiblePath
        console.log(`✅ Found frontend build at: ${frontendPath}`)
        console.log('Directory contents:', fs.readdirSync(possiblePath))
        break
      } else {
        console.log(`❌ index.html not found at: ${indexPath}`)
      }
    } catch (err) {
      console.log(`⚠️  Error checking path ${possiblePath}:`, err.message)
    }
  }
  
  if (frontendPath) {
    console.log(`Serving static files from: ${frontendPath}`)
    // Serve static files
    app.use(express.static(frontendPath))
    
    // Handle client-side routing - return index.html for all non-API routes
    app.get(/^(?!\/?api).*/, (req, res) => {
      res.sendFile(path.join(frontendPath, 'index.html'), (err) => {
        if (err) {
          console.error('Error serving index.html:', err)
          res.status(500).send('Error loading the application')
        }
      })
    })
  } else {
    console.error('Could not find frontend build directory. Tried:', possibleFrontendPaths)
    console.error('Current working directory:', process.cwd())
    console.error('Directory contents at project root:', fs.readdirSync(process.cwd()))
  }
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    nodeVersion: process.version
  })
})

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack)
  const statusCode = err.statusCode || 500
  const message = err.message || 'Internal Server Error'
  res.status(statusCode).json({ success: false, statusCode, message })
})

// Start the server
const PORT = process.env.PORT || 10000
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`)
})