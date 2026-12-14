# Bridge between the app and the embedded Node.js runtime (nodejs-mobile, libnode.so).
# LIBNODE_DIR is set by app/build.gradle.kts (downloaded and checked there).
cmake_minimum_required(VERSION 3.22)
project(vibelife_node CXX)

add_library(node SHARED IMPORTED)
set_target_properties(node PROPERTIES IMPORTED_LOCATION ${LIBNODE_DIR}/bin/${ANDROID_ABI}/libnode.so)

add_library(vibelife-node SHARED node_bridge.cpp)
target_include_directories(vibelife-node PRIVATE ${LIBNODE_DIR}/include/node)
target_link_libraries(vibelife-node node log)
