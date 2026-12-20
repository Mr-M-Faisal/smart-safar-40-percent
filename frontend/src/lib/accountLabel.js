// Keep stored profile names and sign-in details intact.
export function displayName(user) {
  const name = user.name || "";
  const match = /^Demo Commuter (0[1-9]|10)$/.exec(name);
  return user.role === "commuter" && match && user.email === `safar.commuter${match[1]}@example.com`
    ? `Commuter ${match[1]}` : name;
}
