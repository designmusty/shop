import Link from "next/link";
import { prisma } from "@/lib/db/prisma";

/**
 * Page Magasins.
 *
 * Server component. Lecture Prisma directe — même forme que GET
 * /api/admin/stores. Pas de fetch HTTP interne (même processus,
 * Prisma plus rapide). L'endpoint reste disponible pour les
 * consommateurs externes.
 */
export const dynamic = "force-dynamic";

export default async function StoresPage() {
  const stores = await prisma.store.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      city: true,
      country: true,
      currency: true,
      isActive: true,
      owner: { select: { email: true } },
      _count: { select: { products: true, orders: true } },
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Magasins</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {stores.length} magasin{stores.length === 1 ? "" : "s"} sur la plateforme.
        </p>
      </header>

      <div className="overflow-x-auto rounded-md border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-50 text-xs uppercase text-neutral-600">
            <tr>
              <th className="px-4 py-2.5 font-medium">Nom</th>
              <th className="px-4 py-2.5 font-medium">Localisation</th>
              <th className="px-4 py-2.5 font-medium">Propriétaire</th>
              <th className="px-4 py-2.5 font-medium">Devise</th>
              <th className="px-4 py-2.5 font-medium">Produits</th>
              <th className="px-4 py-2.5 font-medium">Commandes</th>
              <th className="px-4 py-2.5 font-medium">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {stores.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-neutral-500">
                  Aucun magasin. Exécutez le script de seed pour en créer.
                </td>
              </tr>
            )}
            {stores.map((s) => (
              <tr key={s.id} className="hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-medium">{s.name}</td>
                <td className="px-4 py-2.5 text-neutral-700">
                  {s.city}, {s.country}
                </td>
                <td className="px-4 py-2.5 text-neutral-700">{s.owner.email}</td>
                <td className="px-4 py-2.5 text-neutral-700">{s.currency}</td>
                <td className="px-4 py-2.5 text-neutral-700 tabular-nums">
                  <Link
                    href={`/admin/products?storeId=${s.id}`}
                    className="text-neutral-700 underline hover:text-neutral-900"
                  >
                    {s._count.products}
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-neutral-700 tabular-nums">
                  {s._count.orders}
                </td>
                <td className="px-4 py-2.5">
                  {s.isActive ? (
                    <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                      actif
                    </span>
                  ) : (
                    <span className="inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                      inactif
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
