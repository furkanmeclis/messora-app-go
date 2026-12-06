package tech.messora.googlesignin

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * "Sign in with Google" through Android's Credential Manager. Google no
 * longer accepts custom URI schemes for new Android clients, so the browser
 * flow of expo-auth-session does not work here.
 */
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MessoraGoogleSignIn")

    // Returns an ID token for the server's web client, carrying the nonce.
    AsyncFunction("signIn") Coroutine { webClientId: String, nonce: String ->
      val activity = appContext.throwingActivity
      val request = GetCredentialRequest.Builder()
        .addCredentialOption(
          GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build()
        )
        .build()
      val credential = try {
        withContext(Dispatchers.Main) {
          CredentialManager.create(activity).getCredential(activity, request).credential
        }
      } catch (e: GetCredentialCancellationException) {
        throw CodedException("ERR_REQUEST_CANCELED", "The person closed the sheet", e)
      } catch (e: GetCredentialException) {
        throw CodedException("ERR_GOOGLE_SIGN_IN", e.message ?: e.type, e)
      }
      if (credential !is CustomCredential ||
        credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
      ) {
        throw CodedException("ERR_GOOGLE_SIGN_IN", "Unexpected credential", null)
      }
      return@Coroutine GoogleIdTokenCredential.createFrom(credential.data).idToken
    }
  }
}
