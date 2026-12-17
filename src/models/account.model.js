const mongoose = require("mongoose")
const ledgerModel = require("./ledger.model")
const accountSchema = new mongoose.Schema({
  user:{
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: [true, "Account must be associated with a user"],
    index: true // Add an index for faster lookups ( for fast searching)
  },
  status:{
    type:String,
    enum:{
      values:["ACTIVE", "FROZEN", "CLOSED"],
      message: "Status must be either ACTIVE, FROZEN, or CLOSED",
    },
    default: "ACTIVE"
  },
  currency:{
    type: String,
    required: [true, "Currency is required"],   
    default:"INR"
  },
  // Bumped on every transfer so that concurrent transfers conflict
  lockVersion:{
    type: Number,
    default: 0,
    select: false
  },
  }, {
    timestamps: true
  })

  accountSchema.index({user:1 ,status:1})

  accountSchema.methods.getBalance = async function (session = null) {
    const balanceData = await ledgerModel.aggregate([
      {$match : { account : this._id}},
      {
        $group:{
          _id:null,
          totalDebit:{
            $sum:{
              $cond:[
                { $eq :["$type", "DEBIT"]},
                "$amount",
                0
              ]
            }
          },

          totalCredit:{
            $sum:{
              $cond:[
                { $eq :["$type", "CREDIT"]},
                "$amount",
                0
              ]
            }
          }

        }
      },

        {
          $project :{
            _id:0,
            balance:{$subtract:[ "$totalCredit", "$totalDebit"]}
          }
      }
    ]).session(session);

    if(balanceData.length===0){
      return 0
    }

    // Decimals are stored as floating point (0.1 + 0.2 != 0.3), so round to paise
    return Math.round(balanceData[0].balance * 100) / 100
  };




  const accountModel = mongoose.model("account", accountSchema)
  module.exports = accountModel