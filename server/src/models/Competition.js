import mongoose from 'mongoose';
const schema=new mongoose.Schema({name:{type:String,required:true},description:String,season:String,startDate:Date,endDate:Date,registrationDeadline:Date,status:{type:String,enum:['draft','active','completed'],default:'draft'},createdBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'}},{timestamps:true});
export default mongoose.model('Competition',schema);
