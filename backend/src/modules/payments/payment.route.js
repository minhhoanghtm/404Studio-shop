import express from "express";
import paymentController from "./payment.controller.js";
import { protectedRoute, customerOnly } from "../../middlewares/auth.middleware.js";

const PaymentRouter = express.Router();

// VNPAY 
PaymentRouter.post('/vnpay/create/:orderId', protectedRoute, customerOnly, paymentController.createVNPayPayment);
PaymentRouter.get('/vnpay/return', paymentController.vnpayReturn);
PaymentRouter.get('/vnpay/ipn', paymentController.vnpayIpn);

// MOMO
PaymentRouter.post('/momo/create/:orderId', protectedRoute, customerOnly, paymentController.createMomoPayment);
PaymentRouter.get('/momo/return', paymentController.momoReturn);
PaymentRouter.post('/momo/ipn', paymentController.momoIpn);
export default PaymentRouter;