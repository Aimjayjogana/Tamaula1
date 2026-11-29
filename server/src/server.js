import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import clubRoutes from './routes/club.js';
import playerRoutes from './routes/player.js';
import matchRoutes from './routes/matches.js';
import transferRoutes from './routes/transfers.js';
const app=express();
app.use(helmet()); app.use(cors({origin:process.env.CLIENT_URL||'http://localhost:5173'}));
app.use(express.json({limit:'2mb'})); app.use(morgan('dev'));
app.use('/api',rateLimit({windowMs:15*60*1000,limit:300,standardHeaders:true,legacyHeaders:false}));
app.get('/api/health',(_,res)=>res.json({status:'ok',service:'TAMAULA API'}));
app.use('/api/auth',authRoutes); app.use('/api/public',publicRoutes);
app.use('/api/admin',adminRoutes); app.use('/api/club',clubRoutes);
app.use('/api/player',playerRoutes); app.use('/api/matches',matchRoutes); app.use('/api/transfers',transferRoutes);
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||500).json({message:err.message||'Server error'});});
const port=process.env.PORT||5000;
mongoose.connect(process.env.MONGO_URI).then(()=>{app.listen(port,()=>console.log(`TAMAULA API running on http://localhost:${port}`));}).catch(e=>{console.error('MongoDB connection failed:',e.message);process.exit(1);});
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to TAMAULA API',
    status: 'running'
  });
});
