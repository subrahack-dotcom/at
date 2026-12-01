// Logo destination: signed-in customers land on the store, visitors on the landing page.
export function homePath(signedIn: boolean): "/" | "/store" {
  return signedIn ? "/store" : "/";
}
