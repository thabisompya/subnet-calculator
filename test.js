// Run with: node test.js
const assert = require('node:assert/strict');
const S = require('./subnet.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}\n     ${err.message}`);
    process.exitCode = 1;
  }
}

test('parses and prints addresses', () => {
  assert.equal(S.parseIp('192.168.1.10'), 3232235786);
  assert.equal(S.ipToString(3232235786), '192.168.1.10');
  assert.equal(S.ipToString(S.parseIp('255.255.255.255')), '255.255.255.255');
});

test('rejects bad addresses', () => {
  assert.throws(() => S.parseIp('256.1.1.1'));
  assert.throws(() => S.parseIp('1.2.3'));
  assert.throws(() => S.parseIp('1.2.3.x'));
});

test('converts between masks and prefixes', () => {
  assert.equal(S.ipToString(S.prefixToMask(27)), '255.255.255.224');
  assert.equal(S.ipToString(S.prefixToMask(0)), '0.0.0.0');
  assert.equal(S.ipToString(S.prefixToMask(32)), '255.255.255.255');
  assert.equal(S.maskToPrefix('255.255.255.224'), 27);
  assert.equal(S.maskToPrefix('255.255.240.0'), 20);
  assert.throws(() => S.maskToPrefix('255.0.255.0'));
});

test('a /27 host address', () => {
  const r = S.calculate('192.168.10.70/27');
  assert.equal(r.network, '192.168.10.64');
  assert.equal(r.broadcast, '192.168.10.95');
  assert.equal(r.firstHost, '192.168.10.65');
  assert.equal(r.lastHost, '192.168.10.94');
  assert.equal(r.usableHosts, 30);
  assert.equal(r.mask, '255.255.255.224');
  assert.equal(r.wildcard, '0.0.0.31');
  assert.equal(r.type, 'Private (RFC 1918)');
});

test('accepts a dotted mask instead of a prefix', () => {
  assert.equal(S.calculate('10.1.2.3 255.0.0.0').cidr, '10.0.0.0/8');
  assert.equal(S.calculate('10.1.2.3/255.255.0.0').cidr, '10.1.0.0/16');
  assert.equal(S.calculate('10.1.2.3/8').usableHosts, 16777214);
});

test('edge prefixes /0, /31 and /32', () => {
  const all = S.calculate('8.8.8.8/0');
  assert.equal(all.network, '0.0.0.0');
  assert.equal(all.broadcast, '255.255.255.255');
  assert.equal(all.usableHosts, 4294967294);

  const p2p = S.calculate('203.0.113.4/31');
  assert.equal(p2p.firstHost, '203.0.113.4');
  assert.equal(p2p.lastHost, '203.0.113.5');
  assert.equal(p2p.usableHosts, 2);
  assert.equal(p2p.broadcast, null);

  const host = S.calculate('192.0.2.7/32');
  assert.equal(host.firstHost, '192.0.2.7');
  assert.equal(host.usableHosts, 1);
});

test('labels special address ranges', () => {
  assert.match(S.addressType(S.parseIp('169.254.10.20')), /APIPA/);
  assert.equal(S.addressType(S.parseIp('172.31.255.1')), 'Private (RFC 1918)');
  assert.equal(S.addressType(S.parseIp('172.32.0.1')), 'Public');
  assert.equal(S.addressType(S.parseIp('127.0.0.1')), 'Loopback');
  assert.equal(S.addressType(S.parseIp('255.255.255.255')), 'Limited broadcast');
});

test('binary view', () => {
  assert.equal(S.toBinary(S.parseIp('192.168.1.10')), '11000000.10101000.00000001.00001010');
});

test('hosts to prefix', () => {
  assert.equal(S.prefixForHosts(1), 30);
  assert.equal(S.prefixForHosts(2), 30);
  assert.equal(S.prefixForHosts(3), 29);
  assert.equal(S.prefixForHosts(50), 26);
  assert.equal(S.prefixForHosts(62), 26);
  assert.equal(S.prefixForHosts(63), 25);
});

test('VLSM plan matches the small-office-network lab', () => {
  const plan = S.planVlsm('192.168.10.0/24', [
    { name: 'MGMT', hosts: 4 },
    { name: 'SALES', hosts: 50 },
    { name: 'IT', hosts: 10 },
    { name: 'ADMIN', hosts: 20 },
  ]);
  assert.deepEqual(
    plan.allocations.map((a) => `${a.name} ${a.cidr}`),
    ['SALES 192.168.10.0/26', 'ADMIN 192.168.10.64/27', 'IT 192.168.10.96/28', 'MGMT 192.168.10.112/29'],
  );
  assert.equal(plan.nextFree, '192.168.10.120');
  assert.equal(plan.addressesLeft, 136);
});

test('VLSM refuses plans that do not fit', () => {
  assert.throws(() => S.planVlsm('192.168.1.0/28', [{ name: 'Big', hosts: 20 }]), /Not enough room/);
  assert.throws(() => S.planVlsm('192.168.1.0/26', [{ name: 'A', hosts: 30 }, { name: 'B', hosts: 30 }, { name: 'C', hosts: 2 }]), /Not enough room/);
  assert.throws(() => S.planVlsm('192.168.1.0/24', [{ name: 'Zero', hosts: 0 }]));
});

test('reads requirement lines', () => {
  assert.deepEqual(S.parseRequirements('Sales, 50\nAdmin 20\n\n  IT: 10  '), [
    { name: 'Sales', hosts: 50 },
    { name: 'Admin', hosts: 20 },
    { name: 'IT', hosts: 10 },
  ]);
  assert.throws(() => S.parseRequirements('Sales lots'));
});

console.log(`\n${passed} tests passed`);
