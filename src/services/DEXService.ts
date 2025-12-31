export class DEXService {
  async getAmountsOut(amountIn: number, path: string[]): Promise<number[]> {
    throw new Error('DEXService.getAmountsOut not implemented');
  }
}

export default DEXService;
