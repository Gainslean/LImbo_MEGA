// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
interface IERC20 { function balanceOf(address) external view returns(uint256); function allowance(address,address) external view returns(uint256); function approve(address,uint256) external returns(bool); }
interface IMintBurn { function mint(address,uint256) external; function burn(address,uint256) external; }
contract LimboMain {
    IMintBurn public leth; IMintBurn public lusdt;
    uint256 public constant APR_BPS=500; uint256 public constant YEAR=365 days;
    uint256 public constant CF_NUM=75; uint256 public constant CF_DEN=100;
    struct Debt{ uint256 principal; uint256 lastUpdated; } mapping(address=>Debt) public debts;
    constructor(address _leth,address _lusdt){ leth=IMintBurn(_leth); lusdt=IMintBurn(_lusdt); }
    function deposit() external payable { require(msg.value>0,"ZERO_VALUE"); leth.mint(msg.sender,msg.value); }
    function withdraw(uint256 amount) external {
        require(amount>0,"ZERO_VALUE"); uint256 newColl = lethBalance(msg.sender)-amount;
        uint256 d = getCurrentDebt(msg.sender); require(d*CF_DEN <= newColl*CF_NUM, "INSUFFICIENT_COLLATERAL");
        leth.burn(msg.sender,amount); (bool ok,) = payable(msg.sender).call{value:amount}(""); require(ok,"ETH_TRANSFER_FAIL");
    }
    function borrow(uint256 amount) external {
        require(amount>0,"ZERO_VALUE"); _accrue(msg.sender); Debt storage D=debts[msg.sender];
        uint256 coll = lethBalance(msg.sender); uint256 newDebt = D.principal + amount;
        require(newDebt*CF_DEN <= coll*CF_NUM, "EXCEEDS_LIMIT"); D.principal = newDebt; lusdt.mint(msg.sender,amount);
    }
    function repay(uint256 amount) external {
        require(amount>0,"ZERO_VALUE"); _accrue(msg.sender); Debt storage D=debts[msg.sender];
        uint256 cur=D.principal; require(cur>0,"NOTHING_TO_REPAY"); lusdt.burn(msg.sender, amount);
        if(amount>=cur){ D.principal=0; } else { D.principal=cur-amount; } D.lastUpdated=block.timestamp;
    }
    function getCurrentDebt(address u) public view returns(uint256){
        Debt memory D=debts[u]; if(D.principal==0) return 0;
        uint256 dt = block.timestamp - D.lastUpdated; uint256 interest = D.principal*APR_BPS*dt/(YEAR*10000);
        return D.principal + interest;
    }
    function getAvailableToBorrow(address u) external view returns(uint256){
        uint256 coll = lethBalance(u); uint256 maxDebt = coll*CF_NUM/CF_DEN; uint256 d = getCurrentDebt(u);
        if(d>=maxDebt) return 0; return maxDebt - d;
    }
    function lethBalance(address u) public view returns(uint256){ return IERC20(address(leth)).balanceOf(u); }
    function _accrue(address u) internal {
        Debt storage D=debts[u]; uint256 p=D.principal; if(p==0){ D.lastUpdated=block.timestamp; return; }
        uint256 dt=block.timestamp-D.lastUpdated; uint256 interest=p*APR_BPS*dt/(YEAR*10000); D.principal=p+interest; D.lastUpdated=block.timestamp;
    }
    receive() external payable {}
}
