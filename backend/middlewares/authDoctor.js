import jwt from "jsonwebtoken";

// doctor authentication middleware
const authDoctor = async (req, res, next) => {
    try {
        const { dtoken } = req.headers // take token from headers

        if (!dtoken) {
            return res.status(401).json({ success: false, message: 'Not Authorized Login Again' })
        } 

        const token_decode = jwt.verify(dtoken, process.env.JWT_SECRET)
        req.body = req.body || {}
        req.body.docId = token_decode.id
        next()
    } catch (error) {
        res.status(401).json({ success: false, message: 'Session expired, please login again' })
    }
}

export default authDoctor
