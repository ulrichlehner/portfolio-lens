package io.portfoliolens.job;

import io.portfoliolens.source.PpException;

/** Exit statuses of the CLI, following the BSD sysexits convention. */
public final class ExitStatus
{
    /** Success, a skipped run, or another run is active. */
    public static final int OK = 0;
    /** Wrong command-line usage or configuration. */
    public static final int CONFIG = 64;
    /** Portfolio Performance is not reachable, rejects the token, or is incompatible. */
    public static final int UNAVAILABLE = 69;
    /** An unexpected internal error. */
    public static final int SOFTWARE = 70;
    /** The output or cache directory cannot be written. */
    public static final int CANT_CREATE = 73;

    /**
     * Portfolio Performance answers, but the file to read is not open or not enabled for the REST API. A
     * temporary state: a host may wait and retry without a time limit.
     */
    public static final int TEMPFAIL = 75;

    private ExitStatus()
    {
    }

    /** The exit status for a failure to read from Portfolio Performance. */
    public static int of(PpException e)
    {
        return e.kind() == PpException.Kind.FILE_NOT_OPEN ? TEMPFAIL : UNAVAILABLE;
    }
}
