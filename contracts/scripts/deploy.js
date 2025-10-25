const hre=require('hardhat'); const fs=require('fs'); require('dotenv').config();
async function main(){
  const [deployer]=await hre.ethers.getSigners(); console.log("Deployer:",deployer.address);
  const ERC=await hre.ethers.getContractFactory("CustomERC20");
  const leth=await ERC.deploy("Limbo Ether","LETH",18); await leth.deployed(); console.log("LETH:",leth.address);
  const lusdt=await ERC.deploy("Limbo USD Test","LUSDT",18); await lusdt.deployed(); console.log("LUSDT:",lusdt.address);
  const Limbo=await hre.ethers.getContractFactory("LimboMain");
  const limbo=await Limbo.deploy(leth.address,lusdt.address); await limbo.deployed(); console.log("LimboMain:",limbo.address);
  await (await leth.transferOwnership(limbo.address)).wait(); await (await lusdt.transferOwnership(limbo.address)).wait();
  console.log("Ownership moved to LimboMain");
  const out={LETH:leth.address,LUSDT:lusdt.address,LIMBO:limbo.address,chainId:6342};
  fs.writeFileSync(__dirname+'/../../frontend/src/contract-addresses.json',JSON.stringify(out,null,2));
  console.log("Addresses written to frontend/src/contract-addresses.json");
}
main().catch(e=>{console.error(e);process.exit(1)});
