import { redirect } from 'next/navigation';

/** Addresses live on the profile page — keep this route as a bookmarkable alias. */
export default function AddressesPage(): never {
  redirect('/profile#delivery-addresses');
}
