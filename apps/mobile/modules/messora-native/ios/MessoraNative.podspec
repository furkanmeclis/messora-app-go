Pod::Spec.new do |s|
  s.name           = 'MessoraNative'
  s.version        = '1.0.0'
  s.summary        = 'Messora: native crash reports (MetricKit) and the per-app language'
  s.description    = 'Collects MetricKit crash diagnostics for the app\'s own error reporting and sets the per-app language.'
  s.author         = 'Messora'
  s.homepage       = 'https://messora.tech'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end
