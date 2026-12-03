import jwt from "jsonwebtoken";

// admin authentication middleware
const authAdmin = async (req, res, next) => {
    try {
        const { atoken } = req.headers // take token from headers

        if (!atoken) {
            return res.status(401).json({ success: false, message: 'Not Authorized Login Again' })
        }

        const token_decode = jwt.verify(atoken, process.env.JWT_SECRET)

        if (token_decode.role !== 'admin') {
            return res.status(401).json({ success: false, message: 'wrong credential Login Again' })
        }
        next()
    } catch (error) {
        res.status(401).json({ success: false, message: 'Session expired, please login again' })
    }
}

export default authAdmin
