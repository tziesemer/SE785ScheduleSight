// /**
//  * @fileoverview Middleware for checking Bearer tokens.
//  * @module middlewares/check-bearer-token.ts
//  * @author Thomas Z McMahon <tz19453n@pace.edu>
//  * @version 0.1
//  */



// import { type RequestHandler } from 'express'
// import jwt from '../utils/jwt'

// const checkBearerToken: RequestHandler = (req, res, next) => {
//   try {
//     const token = req.headers.authorization?.split(' ')[1]

//     if (!token) {
//       return next({
//         statusCode: 400,
//         message: 'Token not provided',
//       })
//     }

//     const auth = jwt.verifyToken(token)

//     if (!auth) {
//       return next({
//         statusCode: 401,
//         message: 'Invalid token',
//       })
//     }

//     req.auth = typeof auth === 'string' ? JSON.parse(auth) : auth

//     next()
//   } catch (error) {
//     next({
//       statusCode: 401,
//       message: 'Invalid token',
//     })
//   }
// }

// export default checkBearerToken
