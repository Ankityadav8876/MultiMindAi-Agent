import api from "../../utils/axios"

export async function verifyPayment(payload) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return (await api.post("/api/billing/verify", payload)).data
    } catch (error) {
      if (attempt === 3 || ![409,502].includes(error.response?.status)) throw error
      await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)))
    }
  }
}
