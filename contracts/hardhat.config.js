require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();
const PRIVATE_KEY = process.env.PRIVATE_KEY || "";
const RPC = process.env.MEGAETH_RPC || "https://carrot.megaeth.com/rpc";
module.exports = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 } } },
  networks: { megaeth: { url: RPC, chainId: 6342, accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [] } }
};
