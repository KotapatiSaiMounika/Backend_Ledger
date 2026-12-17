const mongoose = require("mongoose")
const bcrypt = require("bcryptjs")
const { EMAIL_REGEX } = require("../utils/validate")

const userSchema = mongoose.Schema({
  email:{
    type:String,
    required:[true, "Email is required for creating a user"],
    trim:true,
    lowercase:true,
    match: [EMAIL_REGEX, "Please fill a valid email address"],
    unique:[true, "Email already exists"]
  },
  name:{
    type:String,
    required:[true, "Name is required for creating a user"]
  },
  password:{
    type:String,
    required:[true, "Password is required for creating a user"],
    minlength:[6, "Password must be at least 6 characters long"],
    select:false
  },
  systemUser:{
    type:Boolean,
    default:false,
    immutable:true,
    select:false
  }
},{
    timestamps:true 
  })


userSchema.pre("save", async function(){
  //if the password is not modified then we will not hash it again
  if(!this.isModified("password")){
    return;
  }

  //hash the password with a salt round of 10
  this.password = await bcrypt.hash(this.password, 10)
  return 

})

userSchema.methods.comparePassword = async function(password){
  return await bcrypt.compare(password, this.password)
}

const userModel = mongoose.model("User", userSchema)

module.exports = userModel