import jwt from "jsonwebtoken";
import hospitalModel from "../models/hospitalModel.js";

/*
 * Admin authentication. Two kinds of admin:
 *   superadmin - the owner of the platform (credentials in the environment). Manages hospitals, sees everything.
 *   admin      - the admin of ONE hospital (credentials stored in the database). Sees only that hospital.
 * Tokens issued before hospitals existed carry { role: 'admin' } without a hospital: they could only have come from the
 * environment login, so they keep working as super admin until they expire (1 day).
 * Sets req.admin = { role, hospitalId? }.
 */
const authAdmin = async (req, res, next) => {
    try {
        const { atoken } = req.headers // take token from headers

        if (!atoken) {
            return res.status(401).json({ success: false, message: 'Not Authorized Login Again' })
        }

        const decoded = jwt.verify(atoken, process.env.JWT_SECRET)

        if (decoded.role === 'superadmin' || (decoded.role === 'admin' && !decoded.hid)) {
            req.admin = { role: 'superadmin' }
            return next()
        }

        if (decoded.role === 'admin' && decoded.hid) {
            // a hospital that was switched off locks its admin out immediately, not when the token expires
            const hospital = await hospitalModel.findById(decoded.hid).select('active').lean()
            if (!hospital || !hospital.active) {
                return res.status(401).json({ success: false, message: 'This hospital account is not active. Please contact the platform admin.' })
            }
            req.admin = { role: 'admin', hospitalId: String(decoded.hid) }
            return next()
        }

        return res.status(401).json({ success: false, message: 'wrong credential Login Again' })
    } catch (error) {
        res.status(401).json({ success: false, message: 'Session expired, please login again' })
    }
}

// for routes only the platform owner may use (managing hospitals)
export const requireSuperAdmin = (req, res, next) => {
    if (req.admin?.role !== 'superadmin') {
        return res.status(403).json({ success: false, message: 'Only the super admin can do this' })
    }
    next()
}

export default authAdmin
