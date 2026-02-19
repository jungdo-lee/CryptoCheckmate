import { createPublicClient, http, formatEther } from 'viem';
import { base } from 'viem/chains';
const client = createPublicClient({
    chain: base,
    transport: http()
});
const address = '0x40f6B8Cec887ED2a418888342E4558f53700CDcC';
async function main() {
    console.log(`\n📊 Wallet Balance Check: ${address}\n`);
    // ETH 잔액
    const ethBalance = await client.getBalance({ address: address });
    console.log('ETH Balance:', formatEther(ethBalance), 'ETH');
    // USDC 잔액 (Base USDC)
    const usdcBalance = await client.readContract({
        address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        abi: [{ name: 'balanceOf', type: 'function', inputs: [{ type: 'address' }], outputs: [{ type: 'uint256' }] }],
        functionName: 'balanceOf',
        args: [address]
    });
    console.log('USDC Balance:', Number(usdcBalance) / 1e6, 'USDC');
    // WETH 잔액 (Base WETH)
    const wethBalance = await client.readContract({
        address: '0x4200000000000000000000000000000000000006',
        abi: [{ name: 'balanceOf', type: 'function', inputs: [{ type: 'address' }], outputs: [{ type: 'uint256' }] }],
        functionName: 'balanceOf',
        args: [address]
    });
    console.log('WETH Balance:', formatEther(wethBalance), 'WETH');
}
main().catch(console.error);
