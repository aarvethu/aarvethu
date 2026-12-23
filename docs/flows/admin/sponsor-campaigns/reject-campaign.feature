@flow:ADM-SPONSOR-REJECT @role:admin @ui-verified
Feature: Reject a sponsorship campaign
  As a Super Admin I want to reject a sponsorship campaign so that it does not run.

  Background:
    Given I am signed in as a Super Admin and I open the "Sponsor Campaigns" tab of the Admin console

  Scenario: Admin rejects a campaign
    When I choose "Review campaign" on a campaign in review
    Then I see the campaign details
    When I choose "Reject"
    Then the campaign is marked "Rejected"

  Scenario: Admin explains the rejection
    When I type a reason in "Moderation note"
    Then I see that it is "Shown to the college"
    And the college sees the reason

  Scenario: The decision cannot be saved
    Given the rejection cannot be saved
    Then I see the reason in a message
    And the campaign stays in review
