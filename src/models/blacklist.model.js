const mongoose = require('mongoose')

const tokenBlacklistSchema = new mongoose.Schema({
  token:{
    type:String,
    required:[true,"Token is required to blacklist"],
    unique:true
  },
  // Same moment the JWT itself expires
  expiresAt:{
    type: Date,
    required: true,
    immutable: true
  }
}, {
  timestamps:true
})

// MongoDB deletes the entry once expiresAt has passed
tokenBlacklistSchema.index({ expiresAt:1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("tokenBlacklist", tokenBlacklistSchema);
