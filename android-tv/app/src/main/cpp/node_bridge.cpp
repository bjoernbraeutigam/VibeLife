// Starts Node.js (nodejs-mobile) inside the app's server process and forwards its console output to
// logcat. Node.js can only be started once per process, so the server runs in a process of its own
// (ServerService, android:process=":server").
#include <jni.h>
#include <android/log.h>
#include <pthread.h>
#include <unistd.h>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include "node.h"

namespace {

const char *TAG = "VibeLifeServer";
FILE *logFile = nullptr; // VIBELIFE_LOG: the app shows its end when the server does not start
pthread_mutex_t logLock = PTHREAD_MUTEX_INITIALIZER;

struct Pipe {
    int fd;
    int priority;
};

void *forward(void *arg) {
    Pipe pipe = *static_cast<Pipe *>(arg);
    delete static_cast<Pipe *>(arg);
    int fd = pipe.fd;
    int prio = pipe.priority;
    char buf[2048];
    std::string line;
    ssize_t n;
    while ((n = read(fd, buf, sizeof buf)) > 0) {
        line.append(buf, static_cast<size_t>(n));
        size_t nl;
        while ((nl = line.find('\n')) != std::string::npos) {
            __android_log_write(prio, TAG, line.substr(0, nl).c_str());
            if (logFile) {
                pthread_mutex_lock(&logLock);
                fprintf(logFile, "%s\n", line.substr(0, nl).c_str());
                fflush(logFile);
                pthread_mutex_unlock(&logLock);
            }
            line.erase(0, nl + 1);
        }
    }
    return nullptr;
}

// stdout and stderr into pipes, one thread each writes the lines to logcat.
void redirectOutput() {
    for (int target : {STDOUT_FILENO, STDERR_FILENO}) {
        int p[2];
        if (pipe(p) != 0) continue;
        dup2(p[1], target);
        close(p[1]);
        setvbuf(target == STDOUT_FILENO ? stdout : stderr, nullptr, _IONBF, 0);
        pthread_t t;
        Pipe *arg = new Pipe{p[0], target == STDOUT_FILENO ? ANDROID_LOG_INFO : ANDROID_LOG_WARN};
        if (pthread_create(&t, nullptr, forward, arg) == 0) pthread_detach(t);
        else delete arg;
    }
}

std::string str(JNIEnv *env, jstring s) {
    const char *c = env->GetStringUTFChars(s, nullptr);
    std::string r(c);
    env->ReleaseStringUTFChars(s, c);
    return r;
}

} // namespace

extern "C" JNIEXPORT void JNICALL
Java_io_github_braeubjoern_vibelife_tv_NodeBridge_setEnv(JNIEnv *env, jclass, jstring key, jstring value) {
    setenv(str(env, key).c_str(), str(env, value).c_str(), 1);
}

// Runs Node.js with the given arguments (args[0] is "node") and returns its exit code when it ends.
extern "C" JNIEXPORT jint JNICALL
Java_io_github_braeubjoern_vibelife_tv_NodeBridge_start(JNIEnv *env, jclass, jobjectArray args) {
    const char *log = getenv("VIBELIFE_LOG");
    if (log) logFile = fopen(log, "a");
    redirectOutput();
    jsize argc = env->GetArrayLength(args);
    std::vector<std::string> parts;
    size_t size = 0;
    for (jsize i = 0; i < argc; i++) {
        parts.push_back(str(env, static_cast<jstring>(env->GetObjectArrayElement(args, i))));
        size += parts.back().size() + 1;
    }
    // Node.js expects all arguments in one contiguous block of memory.
    char *block = static_cast<char *>(calloc(size, 1));
    std::vector<char *> argv;
    char *p = block;
    for (const std::string &s : parts) {
        memcpy(p, s.c_str(), s.size());
        argv.push_back(p);
        p += s.size() + 1;
    }
    argv.push_back(nullptr);
    return node::Start(static_cast<int>(argc), argv.data());
}
