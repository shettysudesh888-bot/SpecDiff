/** Converts validated page and limit values into a skip and limit for a query. */
export function pageWindow({ page, limit }) {
  return { skip: (page - 1) * limit, limit };
}

/** Standard paging block returned with every list. */
export function pageInfo({ page, limit, total }) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
