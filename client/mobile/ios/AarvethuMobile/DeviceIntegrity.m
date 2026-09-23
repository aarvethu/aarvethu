#import <Foundation/Foundation.h>
#import <CommonCrypto/CommonDigest.h>
#import <DeviceCheck/DeviceCheck.h>
#import <React/RCTBridgeModule.h>

/** Nonce-bound App Attest evidence for the gateway's high-value requests. */
@interface DeviceIntegrity : NSObject <RCTBridgeModule>
@end

@implementation DeviceIntegrity
RCT_EXPORT_MODULE(DeviceIntegrity)
+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_REMAP_METHOD(attest, attest:(NSString *)nonce resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (@available(iOS 14.0, *)) {
    DCAppAttestService *service = [DCAppAttestService sharedService];
    if (!service.isSupported) {
      reject(@"APP_ATTEST_UNAVAILABLE", @"App Attest is unavailable on this device", nil);
      return;
    }
    NSData *nonceData = [nonce dataUsingEncoding:NSUTF8StringEncoding];
    unsigned char digest[CC_SHA256_DIGEST_LENGTH];
    CC_SHA256(nonceData.bytes, (CC_LONG)nonceData.length, digest);
    NSData *hash = [NSData dataWithBytes:digest length:CC_SHA256_DIGEST_LENGTH];
    [service generateKeyWithCompletionHandler:^(NSString *keyID, NSError *keyError) {
      if (keyError || !keyID) {
        reject(@"APP_ATTEST_KEY", @"Could not create an App Attest key", keyError);
        return;
      }
      [service attestKey:keyID clientDataHash:hash completionHandler:^(NSData *attestation, NSError *attestError) {
        if (attestError || !attestation) {
          reject(@"APP_ATTEST", @"Could not attest this device", attestError);
          return;
        }
        NSDictionary *evidence = @{ @"key_id": keyID, @"attestation": [attestation base64EncodedStringWithOptions:0], @"nonce": nonce };
        NSData *json = [NSJSONSerialization dataWithJSONObject:evidence options:0 error:nil];
        resolve([[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding]);
      }];
    }];
  } else {
    reject(@"APP_ATTEST_UNAVAILABLE", @"App Attest requires iOS 14 or later", nil);
  }
}
@end
