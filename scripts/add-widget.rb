# Agrega al proyecto iOS (generado con "npx cap add ios") el widget de la Actividad en vivo:
# la navegación en la pantalla de bloqueo y en la Dynamic Island. Lo corre GitHub Actions antes de compilar.
# Usa la gema xcodeproj (la misma de CocoaPods).
require 'xcodeproj'
require 'fileutils'

root = File.expand_path('..', __dir__)
proj_path = File.join(root, 'ios/App/App.xcodeproj')
dir = File.join(root, 'ios/App/CicloLimaWidget')
FileUtils.mkdir_p(dir)
%w[CicloLimaWidget.swift NavAttributes.swift Info.plist].each { |f| FileUtils.cp(File.join(root, 'native/widget', f), dir) }

p = Xcodeproj::Project.open(proj_path)
app = p.targets.find { |t| t.name == 'App' } or abort('No encontré el target App')
abort('El widget ya estaba agregado') if p.targets.any? { |t| t.name == 'CicloLimaWidget' }

w = p.new_target(:app_extension, 'CicloLimaWidget', :ios, '16.2', nil, :swift)
group = p.main_group.new_group('CicloLimaWidget', 'CicloLimaWidget')
refs = %w[CicloLimaWidget.swift NavAttributes.swift].map { |f| group.new_file(f) }
group.new_file('Info.plist')
w.add_file_references(refs)
w.add_system_frameworks(%w[WidgetKit SwiftUI ActivityKit])

w.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'pe.ciclolima.app.widget'   # tiene que empezar con el de la app
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = 'CicloLimaWidget/Info.plist'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '16.2'
  s['TARGETED_DEVICE_FAMILY'] = '1'
  s['SWIFT_VERSION'] = '5.0'
  s['SKIP_INSTALL'] = 'YES'
  s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
  s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  s['MARKETING_VERSION'] = '1.0'
  s['CURRENT_PROJECT_VERSION'] = '1'
end

# meter el widget dentro de la app (App.app/PlugIns/CicloLimaWidget.appex)
embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
bf = embed.add_file_reference(w.product_reference, true)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
app.add_dependency(w)

p.save
puts 'Widget de Actividad en vivo agregado'

# atajos de Siri (manos libres con AirPods): native/siri/CicloSiri.swift va en el target App
p = Xcodeproj::Project.open(proj_path)
app = p.targets.find { |t| t.name == 'App' }
FileUtils.cp(File.join(root, 'native/siri/CicloSiri.swift'), File.join(root, 'ios/App/App'))
app_group = p.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' } or abort('No encontré el grupo App')
app.add_file_references([app_group.new_file('CicloSiri.swift')])
p.save
puts 'Atajos de Siri agregados'

# app del Apple Watch (native/watch): va dentro de la app del iPhone en App.app/Watch/CicloLimaWatch.app
p = Xcodeproj::Project.open(proj_path)
app = p.targets.find { |t| t.name == 'App' }
wdir = File.join(root, 'ios/App/CicloLimaWatch')
FileUtils.mkdir_p(wdir)
%w[CicloLimaWatch.swift Info.plist].each { |f| FileUtils.cp(File.join(root, 'native/watch', f), wdir) }
wt = p.new_target(:application, 'CicloLimaWatch', :watchos, '10.0', nil, :swift)
wg = p.main_group.new_group('CicloLimaWatch', 'CicloLimaWatch')
wt.add_file_references([wg.new_file('CicloLimaWatch.swift')])
wg.new_file('Info.plist')
wt.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'pe.ciclolima.app.watchkitapp'   # tiene que empezar con el de la app del iPhone
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = 'CicloLimaWatch/Info.plist'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['SDKROOT'] = 'watchos'
  s['SUPPORTED_PLATFORMS'] = 'watchos watchsimulator'
  s['WATCHOS_DEPLOYMENT_TARGET'] = '10.0'
  s['TARGETED_DEVICE_FAMILY'] = '4'
  s['SWIFT_VERSION'] = '5.0'
  s['SKIP_INSTALL'] = 'YES'
  s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks']
  s['ASSETCATALOG_COMPILER_APPICON_NAME'] = ''
end
wembed = app.new_copy_files_build_phase('Embed Watch Content')
wembed.symbol_dst_subfolder_spec = :products_directory
wembed.dst_path = '$(CONTENTS_FOLDER_PATH)/Watch'
wbf = wembed.add_file_reference(wt.product_reference, true)
wbf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
app.add_dependency(wt)
p.save
puts 'App del Apple Watch agregada'
