/*
 * IPv4 subnet and VLSM calculations.
 * Plain JavaScript with no dependencies: runs in the browser (index.html)
 * and in Node.js (test.js).
 *
 * Addresses are handled as unsigned 32-bit numbers. JavaScript's bitwise
 * operators work on signed 32-bit values, so results are converted back
 * with `>>> 0`.
 */
(function (root) {
  'use strict';

  const MAX_U32 = 0xFFFFFFFF;

  /** "192.168.1.10" -> 3232235786 */
  function parseIp(text) {
    const parts = String(text).trim().split('.');
    if (parts.length !== 4) {
      throw new Error('An IPv4 address has four numbers separated by dots, for example 192.168.1.10');
    }
    let value = 0;
    for (const part of parts) {
      if (!/^\d{1,3}$/.test(part)) {
        throw new Error(`"${part}" is not a number from 0 to 255`);
      }
      const n = Number(part);
      if (n > 255) {
        throw new Error(`${n} is out of range: each part must be 0 to 255`);
      }
      value = value * 256 + n;
    }
    return value;
  }

  /** 3232235786 -> "192.168.1.10" */
  function ipToString(value) {
    return [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.');
  }

  function checkPrefix(prefix) {
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
      throw new Error('The prefix length must be a whole number from 0 to 32');
    }
  }

  /** 24 -> 4294967040 (255.255.255.0) */
  function prefixToMask(prefix) {
    checkPrefix(prefix);
    return prefix === 0 ? 0 : (MAX_U32 << (32 - prefix)) >>> 0;
  }

  /** "255.255.255.224" -> 27. Rejects masks whose 1s are not contiguous. */
  function maskToPrefix(maskText) {
    const mask = parseIp(maskText);
    const inverted = (~mask) >>> 0;
    // For a valid mask, the inverted value is 2^n - 1 (all 1s on the right),
    // so adding 1 clears every bit it shares with itself.
    if ((inverted & (inverted + 1)) !== 0) {
      throw new Error(`${maskText} is not a valid subnet mask: its 1 bits must be contiguous`);
    }
    let prefix = 0;
    for (let bit = 31; bit >= 0; bit--) {
      if ((mask >>> bit) & 1) prefix++;
    }
    return prefix;
  }

  /**
   * Accepts "192.168.10.70/27", "192.168.10.70/255.255.255.224"
   * or "192.168.10.70 255.255.255.224".
   */
  function parseCidr(text) {
    const parts = String(text).trim().split(/\s*\/\s*|\s+/);
    if (parts.length !== 2 || parts[1] === '') {
      throw new Error('Enter an address with a prefix or mask, for example 192.168.10.70/27');
    }
    const address = parseIp(parts[0]);
    const prefix = /^\d{1,2}$/.test(parts[1]) ? Number(parts[1]) : maskToPrefix(parts[1]);
    checkPrefix(prefix);
    return { address, prefix };
  }

  function inBlock(address, network, prefix) {
    const mask = prefixToMask(prefix);
    return ((address & mask) >>> 0) === parseIp(network);
  }

  /** Names the special-purpose range an address belongs to. */
  function addressType(address) {
    const ranges = [
      ['0.0.0.0', 8, 'This network (not usable as a host)'],
      ['10.0.0.0', 8, 'Private (RFC 1918)'],
      ['100.64.0.0', 10, 'Shared address space (carrier-grade NAT)'],
      ['127.0.0.0', 8, 'Loopback'],
      ['169.254.0.0', 16, 'Link-local / APIPA (the PC did not get a DHCP address)'],
      ['172.16.0.0', 12, 'Private (RFC 1918)'],
      ['192.0.2.0', 24, 'Documentation (TEST-NET-1)'],
      ['192.168.0.0', 16, 'Private (RFC 1918)'],
      ['198.18.0.0', 15, 'Benchmark testing'],
      ['198.51.100.0', 24, 'Documentation (TEST-NET-2)'],
      ['203.0.113.0', 24, 'Documentation (TEST-NET-3)'],
      ['224.0.0.0', 4, 'Multicast'],
      ['255.255.255.255', 32, 'Limited broadcast'],
      ['240.0.0.0', 4, 'Reserved'],
    ];
    for (const [network, prefix, label] of ranges) {
      if (inBlock(address, network, prefix)) return label;
    }
    return 'Public';
  }

  /** 3232235786 -> "11000000.10101000.00000001.00001010" */
  function toBinary(value) {
    return value.toString(2).padStart(32, '0').match(/.{8}/g).join('.');
  }

  /** Everything about the subnet that `address` sits in. */
  function describeSubnet(address, prefix) {
    const mask = prefixToMask(prefix);
    const network = (address & mask) >>> 0;
    const totalAddresses = 2 ** (32 - prefix);
    const broadcast = network + totalAddresses - 1;

    let firstHost;
    let lastHost;
    let usableHosts;
    if (prefix === 32) {
      // A single host route
      firstHost = network;
      lastHost = network;
      usableHosts = 1;
    } else if (prefix === 31) {
      // Point-to-point link (RFC 3021): both addresses are usable, no broadcast
      firstHost = network;
      lastHost = broadcast;
      usableHosts = 2;
    } else {
      firstHost = network + 1;
      lastHost = broadcast - 1;
      usableHosts = totalAddresses - 2;
    }

    return {
      address: ipToString(address),
      prefix,
      cidr: `${ipToString(network)}/${prefix}`,
      network: ipToString(network),
      broadcast: prefix >= 31 ? null : ipToString(broadcast),
      firstHost: ipToString(firstHost),
      lastHost: ipToString(lastHost),
      usableHosts,
      totalAddresses,
      mask: ipToString(mask),
      wildcard: ipToString((~mask) >>> 0),
      binaryAddress: toBinary(address),
      binaryMask: toBinary(mask),
      type: addressType(address),
    };
  }

  /** "192.168.10.70/27" -> subnet details */
  function calculate(text) {
    const { address, prefix } = parseCidr(text);
    return describeSubnet(address, prefix);
  }

  /** Smallest prefix whose subnet holds `hosts` usable addresses (2 reserved). */
  function prefixForHosts(hosts) {
    if (!Number.isInteger(hosts) || hosts < 1) {
      throw new Error('Each subnet needs a whole number of hosts, 1 or more');
    }
    let hostBits = 2;
    while (2 ** hostBits - 2 < hosts) hostBits++;
    if (hostBits > 32) throw new Error(`${hosts} hosts is more than IPv4 can hold`);
    return 32 - hostBits;
  }

  /**
   * VLSM: carve `baseText` (e.g. "192.168.10.0/24") into subnets for each
   * requirement [{ name, hosts }]. Largest first, so every subnet starts on a
   * boundary that matches its size.
   */
  function planVlsm(baseText, requirements) {
    const { address, prefix } = parseCidr(baseText);
    const baseNetwork = (address & prefixToMask(prefix)) >>> 0;
    const baseEnd = baseNetwork + 2 ** (32 - prefix); // first address after the block
    const base = `${ipToString(baseNetwork)}/${prefix}`;

    if (!Array.isArray(requirements) || requirements.length === 0) {
      throw new Error('Add at least one subnet, for example "Sales, 50"');
    }

    const sorted = requirements
      .map((req, index) => ({ ...req, index }))
      .sort((a, b) => b.hosts - a.hosts || a.index - b.index);

    let next = baseNetwork;
    const allocations = sorted.map((req) => {
      const name = String(req.name || `Subnet ${req.index + 1}`);
      let needed;
      try {
        needed = prefixForHosts(req.hosts);
      } catch (err) {
        throw new Error(`${name}: ${err.message}`);
      }
      const size = 2 ** (32 - needed);
      if (needed < prefix || next + size > baseEnd) {
        throw new Error(`Not enough room in ${base} for ${name} (${req.hosts} hosts)`);
      }
      const subnet = describeSubnet(next, needed);
      next += size;
      return { name, hostsNeeded: req.hosts, spareHosts: subnet.usableHosts - req.hosts, ...subnet };
    });

    return {
      base,
      allocations,
      addressesLeft: baseEnd - next,
      nextFree: next < baseEnd ? ipToString(next) : null,
    };
  }

  /** "Sales, 50\nAdmin 20" -> [{ name: 'Sales', hosts: 50 }, ...] */
  function parseRequirements(text) {
    return String(text)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(.*?)[\s,:;]+(\d+)$/) || line.match(/^()(\d+)$/);
        if (!match) throw new Error(`Could not read "${line}". Use a name and a number, like "Sales, 50"`);
        return { name: match[1].trim(), hosts: Number(match[2]) };
      });
  }

  const api = {
    parseIp,
    ipToString,
    prefixToMask,
    maskToPrefix,
    parseCidr,
    addressType,
    toBinary,
    describeSubnet,
    calculate,
    prefixForHosts,
    planVlsm,
    parseRequirements,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.Subnet = api;
  }
})(typeof window !== 'undefined' ? window : this);
