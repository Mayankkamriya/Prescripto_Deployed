// What the logged in admin may see. A hospital admin only sees their own hospital, whatever they ask for.
// The super admin sees everything, or one hospital when `requested` (a hospital id) is given.
export const adminScope = (req, requested) => {
  if (req.admin?.role === 'admin') return { hospitalId: req.admin.hospitalId }
  return requested ? { hospitalId: String(requested) } : {}
}

export const isSuperAdmin = (req) => req.admin?.role === 'superadmin'
