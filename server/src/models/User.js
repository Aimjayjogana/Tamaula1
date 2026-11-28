import mongoose from 'mongoose';
const schema=new mongoose.Schema({name:{type:String,required:true,trim:true},email:{type:String,required:true,unique:true,lowercase:true,trim:true},password:{type:String,required:true},role:{type:String,enum:['admin','club','player'],default:'player'},status:{type:String,enum:['pending','approved','rejected'],default:'approved'},club:{type:mongoose.Schema.Types.ObjectId,ref:'Club',default:null},phone:String},{timestamps:true});
export default mongoose.model('User',schema);
