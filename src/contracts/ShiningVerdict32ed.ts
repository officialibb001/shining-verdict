// Platform-owned: written by GoodBuild from the compiled contract. Don't edit by hand.
import type { Address } from "viem";

export const ShiningVerdict32edAbi = [
  {
    "inputs": [],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "inputs": [],
    "name": "ballot",
    "outputs": [
      {
        "internalType": "contract CampusBallot",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const;

/** Deployed addresses by chain id. Empty until you deploy. */
export const ShiningVerdict32edAddress: Partial<Record<number, Address>> = {
  "42220": "0x21ee9244c8bf8ca9f22e49547242c6e821581f5b"
};
