import api from "../../utils/axios"
import { signOut } from "firebase/auth"
import { auth } from "../../utils/firebase"

export default async function logOut() {
  await api.get("/api/auth/logout")
  await signOut(auth)
}
