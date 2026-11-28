import jwt from 'jsonwebtoken';
import User from '../models/User.js';
export async function protect(req,res,next){try{const token=req.headers.authorization?.split(' ')[1];if(!token) return res.status(401).json({message:'Sign in required'});const payload=jwt.verify(token,process.env.JWT_SECRET);req.user=await User.findById(payload.id).select('-password');if(!req.user)return res.status(401).json({message:'Account not found'});next();}catch{return res.status(401).json({message:'Invalid or expired session'});}}
export const allow=(...roles)=>(req,res,next)=>roles.includes(req.user?.role)?next():res.status(403).json({message:'You do not have permission for this action'});
