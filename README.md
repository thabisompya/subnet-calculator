# IPv4 Subnet & VLSM Calculator

![Tests](https://github.com/thabisompya/subnet-calculator/actions/workflows/test.yml/badge.svg)

A browser tool for two everyday networking jobs:

1. **Subnet calculator.** Enter an address with a prefix or mask (`192.168.10.70/27` or `10.20.30.40 255.255.240.0`) to get the network, broadcast, usable host range, host count, wildcard mask, binary view and address type.
2. **VLSM planner.** Enter an address block and how many hosts each department needs. It allocates right-sized subnets, largest first, so each one starts on a valid boundary, and shows how much space is left.

**Live demo:** https://thabisompya.github.io/subnet-calculator/

## Why I built it

Subnetting is the foundation of network design. I wanted a tool I fully understand, rather than a black box, and one that checks the addressing plan for my [small office network lab](https://github.com/thabisompya/small-office-network-). One of the tests reproduces that plan exactly.

## Features

- Accepts a prefix (`/27`) or a dotted mask (`255.255.255.224`), and rejects masks whose bits aren't contiguous
- Handles the edge cases: `/0`, `/31` point-to-point links (RFC 3021) and `/32` host routes
- Labels special ranges: private (RFC 1918), loopback, APIPA/link-local, documentation, multicast, carrier-grade NAT
- Gives the wildcard mask, ready to use in Cisco ACLs and OSPF statements
- Works on a phone, supports dark mode and needs no internet connection or libraries

## How it works

Each IPv4 address is treated as a 32-bit number. The network address is `address AND mask`, the broadcast is the network plus the block size minus one, and usable hosts are the block size minus two. JavaScript's bitwise operators return signed numbers, so results are converted back to unsigned with `>>> 0`.

For VLSM, each requirement becomes the smallest block where `2^hostBits − 2 ≥ hosts`. Sorting largest first keeps every block aligned without gaps.

## Run it

- **In a browser:** open `index.html`. No build step needed.
- **Tests:** `node test.js` (Node.js 18 or later). GitHub Actions runs them on every push.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The page and its interface |
| `subnet.js` | All the calculations, with no dependencies |
| `test.js` | Unit tests, including edge cases and the lab's VLSM plan |
| `.github/workflows/test.yml` | Runs the tests automatically on GitHub |
