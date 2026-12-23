@flow:SUP-GUIDE-APPROVE @role:support @ui-verified
Feature: Approve a guide verification
  As a support user I want to verify a guide’s submitted evidence so that the guide can be listed as verified.

  Background:
    Given I am signed in as a support user and I open the guide verification queue of the support console

  Scenario: Support user verifies a guide
    Then I see the guide verification queue with "Guide-submitted evidence appears here." when there are items
    When I choose "View proof" on a submission
    Then I see the uploaded evidence and the location records
    When I choose "Verify (Step 1)" and then "Approve"
    Then the guide becomes verified

  Scenario: Nothing to verify
    Then I see "Nothing to verify"

  Scenario: Rejecting needs a reason
    When I choose "Reject"
    Then I can write a "Decision reason (optional)"
    And the guide sees the rejection reason in their console
