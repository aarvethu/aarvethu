@flow:ADM-REQ-RESEND @role:admin @ui-verified
Feature: Resend an invitation
  As a Super Admin I want to resend an invitation with a clear outcome.

  Background:
    Given I am signed in as a Super Admin and I open Partner Requests

  Scenario: Delivery failure
    When I resend an unredeemed invitation for an approved slot
    Then the previous link expires and the new delivery is logged against the same slot

  Scenario: Blocked
    When the request is rejected, suspended or already activated
    Then no new invitation is sent

  Scenario: Access outside this role
    When I sign out or use an unauthorised account
    Then access is refused without revealing records or changing anything
