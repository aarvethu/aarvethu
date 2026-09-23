#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import <React/RCTBridgeModule.h>

/** Keychain token vault. ThisDeviceOnly items never enter device backups. */
@interface SecureStore : NSObject <RCTBridgeModule>
@end

@implementation SecureStore
RCT_EXPORT_MODULE(SecureStore)
+ (BOOL)requiresMainQueueSetup { return NO; }

- (NSDictionary *)query:(NSString *)key {
  return @{(__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
           (__bridge id)kSecAttrService: @"in.aarvethu.mobile.auth",
           (__bridge id)kSecAttrAccount: key};
}

RCT_REMAP_METHOD(get, get:(NSString *)key resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
    NSMutableDictionary *query = [[self query:key] mutableCopy];
    query[(__bridge id)kSecReturnData] = @YES;
    query[(__bridge id)kSecMatchLimit] = (__bridge id)kSecMatchLimitOne;
    CFTypeRef result = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
    if (status == errSecItemNotFound) { resolve([NSNull null]); return; }
    if (status != errSecSuccess) { reject(@"SECURE_STORE_READ", @"Keychain read failed", nil); return; }
    NSString *value = [[NSString alloc] initWithData:(__bridge_transfer NSData *)result encoding:NSUTF8StringEncoding];
    resolve(value ?: [NSNull null]);
  });
}

RCT_REMAP_METHOD(set, set:(NSString *)key value:(NSString *)value resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
    NSDictionary *query = [self query:key];
    SecItemDelete((__bridge CFDictionaryRef)query);
    NSMutableDictionary *item = [query mutableCopy];
    item[(__bridge id)kSecValueData] = [value dataUsingEncoding:NSUTF8StringEncoding];
    item[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleWhenUnlockedThisDeviceOnly;
    OSStatus status = SecItemAdd((__bridge CFDictionaryRef)item, NULL);
    if (status != errSecSuccess) { reject(@"SECURE_STORE_WRITE", @"Keychain write failed", nil); return; }
    resolve(nil);
  });
}

RCT_REMAP_METHOD(remove, remove:(NSString *)key resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
    OSStatus status = SecItemDelete((__bridge CFDictionaryRef)[self query:key]);
    if (status != errSecSuccess && status != errSecItemNotFound) { reject(@"SECURE_STORE_REMOVE", @"Keychain delete failed", nil); return; }
    resolve(nil);
  });
}
@end
