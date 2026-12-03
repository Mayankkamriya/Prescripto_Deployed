import jwt from "jsonwebtoken";

// user authentication middleware
const authUser = async (req, res, next) => {
    try {
        const { token } = req.headers // take token from headers

        if (!token) {
            return res.status(401).json({ success: false, message: 'Not Authorized Login Again' })
        }

        const token_decode = jwt.verify(token, process.env.JWT_SECRET)
        req.body = req.body || {}
        req.body.userId = token_decode.id

        next()
    } catch (error) {
        res.status(401).json({ success: false, message: 'Session expired, please login again' })
    }
}

export default authUser
